# VeriPact (`$VPACT`) — Hibe (Grant) ve Hackathon Başvuru Rehberi

Bu dosya; **Base Builder Grants**, **Arbitrum DAO Grants (Questbook)** ve **DoraHacks / ETHGlobal** başvurularında doğrudan kopyalayıp kullanabileceğiniz hazır İngilizce başvuru metinlerini ve Türkçe adım adım yol haritasını içerir.

---

## A. Adım Adım Sıfır Sermaye ile Başvuru Yol Haritası (Türkçe)

1. **Ücretsiz Test Ağına Yükleme (0 \$):**
   - Coinbase Wallet veya MetaMask cüzdanınıza ücretsiz musluklardan (Alchemy / Coinbase Base Sepolia Faucet & Arbitrum Sepolia Faucet) 0.01 Testnet ETH alın.
   - `contracts/.env` dosyası oluşturup test cüzdanınızın private key'ini yazın *(asla gerçek para tuttuğunuz ana cüzdanı kullanmayın, yeni boş bir geliştirici cüzdanı açın)*.
   - `npm run deploy:base-sepolia` ve `npm run deploy:arbitrum-sepolia` komutlarını çalıştırın. Tüm kontrat adresleri otomatik olarak web arayüzüne bağlanır.
2. **Ücretsiz Canlı Yayın (Vercel — 0 \$):**
   - Projeyi ücretsiz bir GitHub hesabına yükleyin (Public repo).
   - `vercel.com` üzerinden GitHub reponuzu bağlayın, Root Directory olarak `web` klasörünü seçin ve ortam değişkenlerine (`GEMINI_API_KEY` — Google AI Studio'dan ücretsiz alınabilir, ve `AI_ORACLE_PRIVATE_KEY`) ekleyin.
   - Artık jürilerin tıklayıp anında deneyebileceği `https://veripact.vercel.app` benzeri canlı bir ürününüz var!
3. **2 Dakikalık Ekran Kaydı (Loom / OBS):**
   - Hibe komiteleri çalışan ürünü videoda görmek ister:
     - `0:00 - 0:30`: Problemi anlatın (Web3 freelance, OTC ve AI ajan ticaretinde güven sorunu).
     - `0:30 - 1:15`: Canlı sitede **AI Oracle Sandbox** sekmesinde başarılı ve başarısız teslimatları denetleyip üretilen gerçek `EIP-712` imzasını gösterin.
     - `1:15 - 2:00`: Test cüzdanıyla tek tıkla **Judge Faucet**'ten `2,500 VPACT + 1,000 USDC` alıp stake edin ve bir emanet işlemini tamamlayarak kazanılan **USDC Real Yield** gelirini gösterin.

---

## B. Hazır Başvuru Metni (Copy-Paste English Pitch for Base & Arbitrum Grants)

### Project Name
**VeriPact (`$VPACT`) — AI-Verified Onchain Escrow & Real Yield Arbitration Protocol**

### One-Line Pitch
Trustless milestone escrow where deliverables are cryptographically audited by an EIP-712 AI Oracle, backed by stake-weighted juror arbitration and multi-asset Real Yield.

### Live Base Sepolia Smart Contracts (`chainId: 84532`)
- **Live Web3 Application (dApp):** https://veripact-ruby.vercel.app
- **Base Builder Code (ERC-8021):** `bc_92rmymio` (Wallet: `0x0f9FD85baE9730fc54ca07412077C812155C70D5`, Verified Tx: `0x2c9e79abcd62ebf9a7649d96d5fade8842e2857786caad5ea8ba5231c2fc66ec`)
- **Repository:** https://github.com/Obilir020/veripact
- **`PactToken ($VPACT)`:** `0xD9BA6C5de8f7f3115D26D53E4c7Bb407c9968618`
- **`VeriPactEscrow`:** `0x2c913EB39ab4631953cACa5434D0c6DA4BF35E39`
- **`RealYieldStaking`:** `0x858504909C3e9B7EbC0D17a7d1eD534a7728212E`
- **`JudgeFaucet`:** `0x28311B629263eFa295e62AD3Cf1467375E0Addd1`
- **`MockUSDC`:** `0xC1d0c5F08397e3183111Cb7d3A3F8a263B6a9400`

### Problem Statement
Billions of dollars in Web3 freelance development, OTC deals, bounty payouts, and emerging agent-to-agent commerce still rely on centralized intermediaries or unsafe "50% upfront" trust assumptions. Existing on-chain escrows lack automated deliverable verification—forcing manual disputes—while most protocol tokens suffer from unsustainable inflationary emissions instead of sharing real revenue.

### Solution & Architecture
VeriPact introduces a hybrid settlement rail built natively for Base and Arbitrum:
1. **Immutable Escrow Vault (`VeriPactEscrow.sol`):** Clients lock `USDC`, `ETH`, or `VPACT` alongside a cryptographic `specHash` and minimum passing score (`50–100`).
2. **EIP-712 AI Deliverable Verification:** When a human freelancer or autonomous AI agent submits a deliverable (GitHub PR, code artifact, API proof), VeriPact's AI Oracle evaluates scope alignment, technical quality, and test verification, returning a signed EIP-712 `AIVerdict`. When verified on-chain with `score >= minAiScore`, funds release instantaneously.
3. **Decentralized Juror Fallback & Sybil Protection (`RealYieldStaking.sol`):** Contested submissions escalate to independent jurors staking `>= 1,000 VPACT`. Voting locks juror stake until dispute resolution to prevent Sybil vote-hopping.
4. **Sustainable Real Yield & Deflationary Mechanics (`PactToken.sol`):** Zero inflation (hard-capped 100M supply). `80%` of collected protocol fees (`0.50%–1.00%`) stream directly to `$VPACT` stakers in `USDC` and `ETH` using `1e36` precision math, while `20%` funds treasury buybacks or burns automatically on-chain.

### Milestone Plan (For Arbitrum Questbook / Base Builder Grants — \$25,000 Total Request)

* **Milestone 1 — Public Testnet Beta & Developer SDK (\$5,000 — Week 3):**
  - Live deployment on Base Sepolia & Arbitrum Sepolia with open-source contracts, 100% unit test coverage, and TypeScript SDK for AI agents to programmatically create/settle escrows.
  - Target KPI: 250+ unique testnet wallets & 500+ AI-verified test settlements.
* **Milestone 2 — Security Review & Mainnet Launch (\$10,000 — Week 6):**
  - Independent smart contract security review, decentralized multi-oracle quorum upgrade (2-of-3 EIP-712 verifier threshold), and Base / Arbitrum Mainnet deployment with Builder Codes attribution.
  - Target KPI: Mainnet deployment + first \$50,000 in organic escrow TVL/volume.
* **Milestone 3 — Agentic Commerce & GitHub Webhook Integration (\$10,000 — Week 10):**
  - Automated GitHub PR merge triggers + x402 / autonomous agent payment hooks enabling zero-click bounty payouts across ecosystem DAOs.
  - Target KPI: 10+ partner DAO/project integrations & \$250,000+ cumulative settled escrow volume.
