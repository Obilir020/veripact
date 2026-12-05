![VeriPact Cover Banner](./media/veripact-cover-banner.jpg)

# VeriPact (`$VPACT`) — AI-Verified Onchain Escrow & Real Yield Arbitration

> **Trustless Milestone Settlement for Humans & Autonomous Agents on Base and Arbitrum.**

VeriPact eliminates counterparty risk in Web3 freelance work, OTC agreements, and agent-to-agent commerce. Clients lock **USDC**, **ETH**, or **`$VPACT`** into an immutable smart contract alongside verifiable acceptance criteria (`specHash`). When a provider submits a deliverable, an **EIP-712 AI Oracle** evaluates the artifact against the specification and signs a cryptographic verdict that settles payment automatically—routing **80% of protocol fees** as non-inflationary **Real Yield** to `$VPACT` stakers and **20%** to automated on-chain burn / treasury buybacks.

---

## Live Deployment — Base Sepolia (`chainId: 84532`)

- **Live Web3 dApp & AI Sandbox:** https://veripact-ruby.vercel.app
- **GitHub Repository:** https://github.com/Obilir020/veripact

| Contract | Address | Explorer |
| :--- | :--- | :--- |
| **`PactToken ($VPACT)`** | `0xD9BA6C5de8f7f3115D26D53E4c7Bb407c9968618` | [View on Basescan](https://sepolia.basescan.org/address/0xD9BA6C5de8f7f3115D26D53E4c7Bb407c9968618) |
| **`VeriPactEscrow`** | `0x2c913EB39ab4631953cACa5434D0c6DA4BF35E39` | [View on Basescan](https://sepolia.basescan.org/address/0x2c913EB39ab4631953cACa5434D0c6DA4BF35E39) |
| **`RealYieldStaking`** | `0x858504909C3e9B7EbC0D17a7d1eD534a7728212E` | [View on Basescan](https://sepolia.basescan.org/address/0x858504909C3e9B7EbC0D17a7d1eD534a7728212E) |
| **`JudgeFaucet`** | `0x28311B629263eFa295e62AD3Cf1467375E0Addd1` | [View on Basescan](https://sepolia.basescan.org/address/0x28311B629263eFa295e62AD3Cf1467375E0Addd1) |
| **`MockUSDC (Testnet)`** | `0xC1d0c5F08397e3183111Cb7d3A3F8a263B6a9400` | [View on Basescan](https://sepolia.basescan.org/address/0xC1d0c5F08397e3183111Cb7d3A3F8a263B6a9400) |
| **`VeriPactCallbackReceiver`** | `0x534ff5D2b300C8b952143339db6e0A7170443578` | [View on Basescan](https://sepolia.basescan.org/address/0x534ff5D2b300C8b952143339db6e0A7170443578) |

---

## Reactive Network (Lasna Omni `5318007`) — Autonomous Cross-Chain Loop & Latency Benchmark

VeriPact uses **Reactive Network Omni (`reactive-lib-omni` / `0x8888...`)** to monitor `DeliverableSubmitted` events on **Base Sepolia (`84532`)** and autonomously trigger low-latency AI audit queue callbacks—strictly using `block.timestamp` (never block counts) for compatibility with Base Sepolia's 200ms Flashblocks.

- **Lasna Reactive Contract (`VeriPactReactiveMonitor`):** [`0xC1d0c5F08397e3183111Cb7d3A3F8a263B6a9400`](https://lasna.reactscan.net/address/0xC1d0c5F08397e3183111Cb7d3A3F8a263B6a9400)
- **Base Sepolia Callback Contract (`VeriPactCallbackReceiver`):** [`0x534ff5D2b300C8b952143339db6e0A7170443578`](https://sepolia.basescan.org/address/0x534ff5D2b300C8b952143339db6e0A7170443578)

### Verified End-to-End Loop Transaction Hashes & Measured Latency
1. **Origin Event Tx (Base Sepolia — `submitDeliverable`):** [`0x13baaff1fda2b1bc4a552c01e7f8e271c25f4c92462da589f275f079de5d4d2d`](https://sepolia.basescan.org/tx/0x13baaff1fda2b1bc4a552c01e7f8e271c25f4c92462da589f275f079de5d4d2d)
2. **Reactive Execution Tx (Lasna `5318007` — `react()` -> `requestCallbackV_1_0`):** [`0x52624f39d746915783519e21a02988907a142b5a311b021a3cf5fc485f7cb541`](https://lasna.reactscan.net/tx/0x52624f39d746915783519e21a02988907a142b5a311b021a3cf5fc485f7cb541)
3. **Triggered Callback Tx (Base Sepolia — `onDeliverableSubmitted`):** [`0xf9b79c081f242957f7ae2be7e5e00e59f940bc6204260b7f13d9f95128dc5429`](https://sepolia.basescan.org/tx/0xf9b79c081f242957f7ae2be7e5e00e59f940bc6204260b7f13d9f95128dc5429)
- **Measured End-to-End Loop Latency:** **`2,373 ms`** post-origin confirmation (**`1s` on-chain block-timestamp delta**, `8,821 ms` total broadcast-to-callback finality).

---

## Key Protocol Features

1. **Cryptographic AI Settlement (`EIP-712 AIVerdict`)**
   - Powered by Google Gemini (`gemini-4-hydrogen` via `@google/genai` Structured Output) + deterministic rubric fallback.
   - Evaluates scope completeness, technical quality, and test/security verification, signing an EIP-712 typed payload verified on-chain by `VeriPactEscrow.sol`.
2. **Non-Inflationary `$VPACT` Tokenomics & Real Yield**
   - Fixed maximum supply of **100,000,000 `VPACT`** (zero minting capability post-deployment, EIP-2612 gasless `Permit` enabled).
   - **500 `VPACT` Staked:** Unlocks a **50% protocol fee discount** (`0.50%` instead of `1.00%`).
   - **1,000 `VPACT` Staked:** Qualifies the holder as an independent **Dispute Juror** and earns multi-asset **Real Yield** (`USDC` + `ETH`) with `1e36` precision accounting (zero 6-decimal USDC truncation).
   - **Deflationary Burn:** When fees are paid in `$VPACT`, **20%** is permanently burned on-chain inside `_distributeProtocolFee`.
3. **Decentralized Juror Arbitration & Anti-Sybil Locks**
   - Either party can escalate a submitted deal to `$VPACT` Juror Arbitration.
   - Voting locks the juror's staked `$VPACT` until `votingEndsAt` (`StakeLockedByActiveVote`), preventing flash-transfer Sybil double-voting.
4. **Zero-Stuck-Funds Safety Valves**
   - `claimExpiredRefund`: 100% fee-free refund if the provider misses the deadline without submitting.
   - `claimAutoReleaseAfterTimeout`: Protects providers after a 7-day grace window if the client/oracle becomes unresponsive.
5. **Base Builder Attribution Ready**
   - Built-in support for `NEXT_PUBLIC_BASE_BUILDER_CODE` (`dataSuffix` in Wagmi/Viem) for verifiable on-chain Base ecosystem attribution.

---

## Repository Structure

```text
VeriPact/
├── contracts/                  # Hardhat + Solidity 0.8.24 + OpenZeppelin v5
│   ├── contracts/
│   │   ├── PactToken.sol       # Fixed-supply $VPACT ERC-20 + EIP-2612 Permit + Burn tracking
│   │   ├── RealYieldStaking.sol# Multi-asset (ETH/USDC/VPACT) 1e36 Real Yield & Juror registry
│   │   ├── VeriPactEscrow.sol  # Core EIP-712 AI Escrow + Dispute Arbitration + Timelocks
│   │   ├── MockUSDC.sol        # 6-decimal Testnet USDC
│   │   └── JudgeFaucet.sol     # One-click 2,500 VPACT + 1,000 USDC starter pack for reviewers
│   ├── scripts/deploy.ts       # Automated multi-chain deploy & frontend manifest sync
│   └── test/VeriPact.test.ts   # Full security, Permit, Real Yield, Burn & Arbitration test suite
├── web/                        # Next.js 14 App Router + Tailwind + Wagmi v2 / Viem + Gemini SDK
│   └── src/
│       ├── app/api/verify/     # EIP-712 AI Deliverable Auditor endpoint
│       ├── app/page.tsx        # Bilingual (EN/TR) Dashboard + Instant Zero-Wallet Sandbox
│       └── lib/                # Typed ABIs, Wagmi multi-chain config & deployment registry
└── GRANT_PROPOSAL.md           # Ready-to-submit Base, Arbitrum Questbook & Hackathon templates
```

---

## Quick Start (Local Sandbox & Judge Demo)

### 1. Run Smart Contract Tests
```bash
cd contracts
npm install
npx hardhat test
```

### 2. Launch Local Blockchain & Deploy Contracts (Optional Full On-Chain Local Flow)
```bash
# Terminal 1: Start local Hardhat EVM node
cd contracts
npx hardhat node

# Terminal 2: Deploy all 5 contracts & auto-sync addresses to web/src/lib/deployments.json
cd contracts
npm run deploy:local
```

### 3. Launch Web3 Application & Live AI Sandbox
```bash
cd web
cp .env.example .env.local
npm install
npm run dev
```
Open `http://localhost:3000` to test the **Zero-Wallet AI Oracle Sandbox** immediately, or connect MetaMask / Coinbase Wallet / Rabby to interact with live smart contracts.

---

## Deploying to Base Sepolia & Arbitrum Sepolia (0 $ Free Testnets)

1. Get free testnet ETH from a Base Sepolia or Arbitrum Sepolia faucet.
2. Add `DEPLOYER_PRIVATE_KEY` to `contracts/.env`.
3. Deploy with one command:
   ```bash
   cd contracts
   npm run deploy:base-sepolia
   # or
   npm run deploy:arbitrum-sepolia
   ```
   Addresses are automatically written to `web/src/lib/deployments.json`!
