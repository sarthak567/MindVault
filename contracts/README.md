## MindVault contracts

### Setup
Copy env:
- `copy .env.example .env` (PowerShell: `Copy-Item .env.example .env`)

Set:
- `SEPOLIA_RPC_URL`
- `DEPLOYER_PRIVATE_KEY` (Sepolia-funded)

### Commands
- Install: `npm install`
- Test: `npm test`
- Deploy (writes frontend addresses): `npm run deploy:sepolia`

### Contracts
- `VaultRegistry`: user public key (for circle key envelopes) + encrypted settings CID
- `MessageStore`: encrypted vault + circle messages (ciphertext only)
- `InsightStore`: encrypted insight snapshots (ciphertext only)
- `CircleManager`: circles + per-member encrypted key envelopes
- `FundingEscrow`: encrypted funding requests + sponsor payouts
- `RecoveryBadge`: soulbound NFT badge

