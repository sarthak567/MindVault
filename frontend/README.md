## MindVault frontend

### Setup
Copy env:
- `copy .env.example .env.local` (PowerShell: `Copy-Item .env.example .env.local`)

Set:
- `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (WalletConnect Cloud)
- `NEXT_PUBLIC_IPFS_GATEWAY` (default ok)
- `IPFS_UPLOAD_TOKEN` (Web3.Storage API token; server-side)

### Run
- Install: `npm install`
- Dev: `npm run dev`
- Build: `npm run build`

### Contracts wiring
After deploying contracts from `../contracts`, the deploy script writes:
- `src/generated/contracts.json`

