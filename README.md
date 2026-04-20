## MindVault (ShadowCare Protocol)

**MindVault is a privacy-first mental health companion** where users can journal, reflect, and optionally collaborate with trusted people (support circles / therapists) **without exposing sensitive plaintext to servers**.

- **Plaintext never leaves the device**
- Messages are **encrypted in the browser**
- The blockchain stores **ciphertext only**
- Optional file attachments are **encrypted locally** and stored on **IPFS** (CID referenced inside encrypted payload)

This project was designed to be **demoable + evaluatable**: it runs on **Hardhat (local)** for a fully functional walkthrough, and it can also target **Sepolia** for a public testnet deployment.

---

## Real-world problem we are solving

Mental health notes are among the most sensitive personal data a person can generate. In the real world:

- Users avoid journaling or seeking help because they fear **surveillance, stigma, leaks, or misuse**
- Centralized apps create a **single point of failure** (database breaches, insider access, policy changes)
- Even well-meaning platforms typically require trust in servers that can see or process user content

**MindVault reduces the trust requirement.** It proves a simple idea: users can get useful features (journaling, insights, controlled sharing) while keeping sensitive content **end-to-end encrypted** by default.

---

## Why it’s impactful in the real world

- **Safety**: if infrastructure is compromised, attackers still only get ciphertext
- **User agency**: sharing is explicit and permissioned (support circles / verified therapist flow)
- **Auditability**: important actions (saving snapshots, sharing disclosures) can be verified on-chain
- **Portability**: users can keep their encrypted history independent of a single vendor

This does *not* replace professional care. It is a **privacy-preserving companion** that can lower barriers to starting or continuing the help-seeking process.

---

## What you can do in the app (features)

- **Wallet-based “anonymous session”**
  - No email/password signup needed
  - Users derive a private vault key from a wallet signature (never stored by the app)

- **Vault (encrypted journaling)**
  - Write messages that are encrypted locally
  - Store ciphertext on-chain (Sepolia or Hardhat local)

- **Encrypted attachments (optional)**
  - Attach a file
  - File is encrypted locally and uploaded to IPFS via `web3.storage`
  - The CID + filename are saved inside the encrypted message payload

- **Insights (local analysis + confidential storage)**
  - Decrypt messages locally, compute mood/risk/trigger signals locally
  - Store a compact snapshot on-chain using CoFHE-compatible encrypted primitives

- **Support circles**
  - Create a circle with a per-circle symmetric key
  - Invite members using an encrypted key envelope (sealed box)
  - Circle messages are encrypted with the circle key (ciphertext stored on-chain)

- **Safety settings + therapist allowlist**
  - Save disclosure policy (critical-only, allowlist-only)
  - Maintain an allowlist of verified therapist addresses

- **Verified therapist disclosure flow**
  - If user policies allow: share an encrypted snapshot to a verified therapist
  - Payload is encrypted to the therapist’s registered privacy key

---

## Architecture (high level)

### Frontend (`frontend/`)

- **Next.js (App Router)** UI
- **wagmi + RainbowKit** wallet connection and contract writes/reads
- **Client-side encryption**
  - AES-GCM for vault messages and attachments
  - X25519 sealed envelopes (TweetNaCl) for circle keys / therapist disclosures
- **IPFS upload** via a Next.js route (`/api/ipfs/upload`) using `web3.storage`

### Smart contracts (`contracts/`)

Hardhat + Solidity contracts for:

- `MessageStore`: ciphertext-only message storage (vault + circles)
- `CircleManager`: circles + membership + key envelope hashes
- `VaultRegistry`: user privacy public keys (x25519) and settings pointer
- `SafetySettingsRegistry`: on-chain enforcement settings + therapist allowlist
- `TherapistRegistry`: owner-managed verified therapist registry
- `TherapistDisclosureBoard`: on-chain disclosures encrypted for therapist
- `ConfidentialInsights`: CoFHE-compatible encrypted snapshot storage
- `FundingEscrow`: encrypted funding requests + sponsor payouts
- `RecoveryBadge`: soulbound NFT badge

---

## Repo structure

- `contracts/`: Hardhat + Solidity
- `frontend/`: Next.js app

---

## Quickstart (recommended): fully functional local demo (Hardhat)

### Prerequisites

- Node.js **20+**
- A browser wallet (e.g. MetaMask)

### 1) Install dependencies

From repo root:

```bash
npm install
```

### 2) Start a local chain (Hardhat)

In one terminal:

```bash
cd contracts
npx hardhat node
```

### 3) Deploy contracts to local chain

In a second terminal:

```bash
cd contracts
npm run deploy:local
```

This writes contract addresses to:

- `frontend/src/generated/contracts.json`

### 4) Run the frontend

```bash
cd frontend
Copy-Item .env.example .env.local
npm run dev
```

Open the app at `http://localhost:3000`.

### 5) Connect wallet to the correct network

- Add the **Hardhat** network in MetaMask (RPC `http://127.0.0.1:8545`, chainId `31337`)
- Import one of the **Hardhat node accounts** (private keys are printed by the node)
- The UI shows a **Wrong network** banner with a switch button if you’re on the wrong chain

---

## Quickstart (optional): Sepolia deployment

### Contracts

1. Create `contracts/.env`:

```bash
cd contracts
Copy-Item .env.example .env
```

2. Set:

- `SEPOLIA_RPC_URL`
- `DEPLOYER_PRIVATE_KEY` (Sepolia-funded)

3. Deploy:

```bash
cd contracts
npm run deploy:sepolia
```

### Frontend

1. Create `frontend/.env.local`:

```bash
cd frontend
Copy-Item .env.example .env.local
```

2. Set:

- `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (WalletConnect Cloud)
- (optional) `IPFS_UPLOAD_TOKEN` to enable attachments

3. Run:

```bash
cd frontend
npm run dev
```

---

## Environment variables

### `frontend/.env.local`

- `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`: WalletConnect Cloud project id (recommended)
- `NEXT_PUBLIC_SEPOLIA_RPC_URL`: RPC URL for Sepolia
- `NEXT_PUBLIC_HARDHAT_RPC_URL`: RPC URL for local Hardhat (`http://127.0.0.1:8545`)
- `NEXT_PUBLIC_ENABLE_ATTACHMENT_UPLOADS`: `true` to enable attachment uploads (requires token)
- `NEXT_PUBLIC_IPFS_GATEWAY`: gateway base URL (default `https://ipfs.io/ipfs/`)
- `IPFS_UPLOAD_TOKEN`: server-side token for `web3.storage` uploads

### `contracts/.env`

- `SEPOLIA_RPC_URL`
- `DEPLOYER_PRIVATE_KEY`
- `ETHERSCAN_API_KEY` (optional)

---

## Demo script (for evaluation)

Use this sequence to show end-to-end correctness quickly:

1. **Connect wallet**
2. **Vault**
   - Send 2–3 encrypted messages
   - (Optional) attach a file if IPFS uploads are enabled
3. **Insights**
   - Click **Update insights**
   - Show mood/risk/trigger results
4. **Settings**
   - Register privacy key
   - Configure safety rules + allowlist (if therapist contracts deployed)
5. **Circles**
   - Register circle key
   - Create a circle
   - Invite another local account (envelope flow)
   - Send an encrypted circle message and show it decrypting for members

---

## Security & privacy notes (important)

- **No plaintext storage**: the chain stores ciphertext, and attachments are encrypted before upload.
- **Key derivation**: a symmetric vault key is derived from a wallet signature; keys are not uploaded.
- **Threat model**: this protects against server compromise and accidental leakage; it does not protect against a compromised user device.

---

## Future roadmap (what we would build next)

- **Better crisis support UX**
  - Region-based helplines, consented emergency contact workflow
  - “Safe mode” UI and stronger guardrails when crisis signals appear

- **Real therapist workflow**
  - Therapist portal to read disclosures, request consented follow-ups
  - Stronger verification (credentials + attestations)

- **Improved insights**
  - More robust NLP (still computed locally), trend charts, journaling prompts
  - Opt-in research mode with privacy-preserving aggregation

- **Key recovery & device migration**
  - Optional social recovery / threshold recovery
  - Encrypted backup export/import

- **Gas + UX**
  - Batch writes, cheaper storage patterns, better offline-first caching
  - Optional L2 deployment for lower fees

---

## Build & quality checks

From repo root:

```bash
npm --workspace contracts test
npm --workspace frontend run build
npm --workspace frontend run lint
```


