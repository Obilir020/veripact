import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";

describe("VeriPact ($VPACT) Protocol Suite", function () {
  async function deployProtocolFixture() {
    const [owner, treasury, aiOracle, client, provider, juror1, juror2, outsider] =
      await ethers.getSigners();

    const PactToken = await ethers.getContractFactory("PactToken");
    const pact = await PactToken.deploy(owner.address, owner.address);
    await pact.waitForDeployment();

    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    const usdc = await MockUSDC.deploy(owner.address);
    await usdc.waitForDeployment();

    const JudgeFaucet = await ethers.getContractFactory("JudgeFaucet");
    const faucet = await JudgeFaucet.deploy(
      await pact.getAddress(),
      await usdc.getAddress(),
      owner.address
    );
    await faucet.waitForDeployment();

    // Authorize faucet as testnet USDC minter & fund with 5M VPACT
    await usdc.setMinter(await faucet.getAddress(), true);
    await pact.transfer(await faucet.getAddress(), ethers.parseEther("5000000"));

    const RealYieldStaking = await ethers.getContractFactory("RealYieldStaking");
    const staking = await RealYieldStaking.deploy(
      await pact.getAddress(),
      await usdc.getAddress(),
      owner.address
    );
    await staking.waitForDeployment();

    const VeriPactEscrow = await ethers.getContractFactory("VeriPactEscrow");
    const escrow = await VeriPactEscrow.deploy(
      await pact.getAddress(),
      await staking.getAddress(),
      aiOracle.address,
      treasury.address,
      owner.address
    );
    await escrow.waitForDeployment();

    await staking.setEscrowContract(await escrow.getAddress());

    // Distribute test balances
    await usdc.mint(client.address, 50_000n * 10n ** 6n);
    await pact.transfer(client.address, ethers.parseEther("5000"));
    await pact.transfer(juror1.address, ethers.parseEther("3000"));
    await pact.transfer(juror2.address, ethers.parseEther("1500"));

    return {
      pact,
      usdc,
      faucet,
      staking,
      escrow,
      owner,
      treasury,
      aiOracle,
      client,
      provider,
      juror1,
      juror2,
      outsider,
    };
  }

  describe("1. Tokenomics ($VPACT) & Judge Faucet", function () {
    it("enforces fixed 100M VPACT supply and tracks deflationary burns", async function () {
      const { pact, client } = await deployProtocolFixture();
      expect(await pact.name()).to.equal("VeriPact");
      expect(await pact.symbol()).to.equal("VPACT");
      expect(await pact.totalSupply()).to.equal(ethers.parseEther("100000000"));

      await pact.connect(client).burn(ethers.parseEther("250"));
      expect(await pact.totalBurned()).to.equal(ethers.parseEther("250"));
      expect(await pact.totalSupply()).to.equal(ethers.parseEther("99999750"));
    });

    it("dispenses Judge Starter Pack (2,500 VPACT + 1,000 USDC) with cooldown", async function () {
      const { faucet, pact, usdc, outsider } = await deployProtocolFixture();

      await faucet.connect(outsider).claimStarterPack();
      expect(await pact.balanceOf(outsider.address)).to.equal(
        ethers.parseEther("2500")
      );
      expect(await usdc.balanceOf(outsider.address)).to.equal(1_000n * 10n ** 6n);

      await expect(
        faucet.connect(outsider).claimStarterPack()
      ).to.be.revertedWithCustomError(faucet, "CooldownActive");
    });
  });

  describe("2. Gasless Permit Staking & 6-Decimal USDC Real Yield", function () {
    it("supports EIP-2612 stakeWithPermit and unlocks fee discount + juror status", async function () {
      const { pact, staking, juror1 } = await deployProtocolFixture();
      const amount = ethers.parseEther("1200");
      const deadline = (await time.latest()) + 3600;
      const nonce = await pact.nonces(juror1.address);
      const chainId = (await ethers.provider.getNetwork()).chainId;

      const domain = {
        name: "VeriPact",
        version: "1",
        chainId,
        verifyingContract: await pact.getAddress(),
      };
      const types = {
        Permit: [
          { name: "owner", type: "address" },
          { name: "spender", type: "address" },
          { name: "value", type: "uint256" },
          { name: "nonce", type: "uint256" },
          { name: "deadline", type: "uint256" },
        ],
      };
      const sig = await juror1.signTypedData(domain, types, {
        owner: juror1.address,
        spender: await staking.getAddress(),
        value: amount,
        nonce,
        deadline,
      });
      const { v, r, s } = ethers.Signature.from(sig);

      await staking
        .connect(juror1)
        .stakeWithPermit(amount, deadline, v, r, s);

      expect(await staking.stakedBalance(juror1.address)).to.equal(amount);
      expect(await staking.hasFeeDiscount(juror1.address)).to.equal(true);
      expect(await staking.isEligibleJuror(juror1.address)).to.equal(true);
    });

    it("flushes unallocated rewards to first staker with zero USDC truncation", async function () {
      const { pact, usdc, staking, owner, juror1 } =
        await deployProtocolFixture();

      // Send 25 USDC reward BEFORE anyone has staked
      const usdcReward = 25n * 10n ** 6n;
      await usdc.connect(owner).approve(await staking.getAddress(), usdcReward);
      await staking
        .connect(owner)
        .notifyRewardAmount(await usdc.getAddress(), usdcReward);

      expect(await staking.pendingUnallocated(await usdc.getAddress())).to.equal(
        usdcReward
      );

      // First staker stakes 2,000 VPACT -> immediately captures unallocated 25 USDC
      const stakeAmt = ethers.parseEther("2000");
      await pact.connect(juror1).approve(await staking.getAddress(), stakeAmt);
      await staking.connect(juror1).stake(stakeAmt);

      expect(
        await staking.earned(juror1.address, await usdc.getAddress())
      ).to.equal(usdcReward);

      const balBefore = await usdc.balanceOf(juror1.address);
      await staking.connect(juror1).claimRewards();
      const balAfter = await usdc.balanceOf(juror1.address);
      expect(balAfter - balBefore).to.equal(usdcReward);
    });
  });

  describe("3. EIP-712 AI Verification & Automated Settlement", function () {
    it("verifies AI Oracle signature, rejects forgeries, settles USDC & distributes Real Yield", async function () {
      const {
        pact,
        usdc,
        staking,
        escrow,
        treasury,
        aiOracle,
        client,
        provider,
        juror1,
        outsider,
      } = await deployProtocolFixture();

      // Juror1 stakes 1,000 VPACT to earn Real Yield; Client stakes 500 VPACT for 50% fee discount
      await pact
        .connect(juror1)
        .approve(await staking.getAddress(), ethers.parseEther("1000"));
      await staking.connect(juror1).stake(ethers.parseEther("1000"));

      await pact
        .connect(client)
        .approve(await staking.getAddress(), ethers.parseEther("500"));
      await staking.connect(client).stake(ethers.parseEther("500"));

      // Client creates a 2,000 USDC escrow (0.50% discounted fee = 10 USDC)
      const dealAmount = 2_000n * 10n ** 6n;
      const deadline = (await time.latest()) + 7 * 86400;
      const specHash = ethers.id("Build ERC-4337 Paymaster SDK with unit tests");

      await usdc
        .connect(client)
        .approve(await escrow.getAddress(), dealAmount);
      await escrow
        .connect(client)
        .createDeal(
          provider.address,
          await usdc.getAddress(),
          dealAmount,
          deadline,
          85,
          specHash,
          "ipfs://spec-paymaster-sdk"
        );

      const deliverableHash = ethers.id("https://github.com/dev/paymaster-pr-1");
      await escrow
        .connect(provider)
        .submitDeliverable(1, deliverableHash, "ipfs://deliverable-pr-1");

      const chainId = (await ethers.provider.getNetwork()).chainId;
      const domain = {
        name: "VeriPactEscrow",
        version: "1",
        chainId,
        verifyingContract: await escrow.getAddress(),
      };
      const types = {
        AIVerdict: [
          { name: "dealId", type: "uint256" },
          { name: "specHash", type: "bytes32" },
          { name: "deliverableHash", type: "bytes32" },
          { name: "score", type: "uint8" },
          { name: "reportURI", type: "string" },
          { name: "sigDeadline", type: "uint256" },
        ],
      };

      const sigDeadline = (await time.latest()) + 1800;
      const reportURI = "ipfs://ai-audit-report-score-94";
      const verdictValue = {
        dealId: 1n,
        specHash,
        deliverableHash,
        score: 94,
        reportURI,
        sigDeadline,
      };

      // Forged signature by outsider MUST fail
      const forgedSig = await outsider.signTypedData(
        domain,
        types,
        verdictValue
      );
      await expect(
        escrow.verifyAndSettleWithAI(1, 94, reportURI, sigDeadline, forgedSig)
      ).to.be.revertedWithCustomError(escrow, "InvalidOracleSignature");

      // Valid AI Oracle signature succeeds & settles deal!
      const validSig = await aiOracle.signTypedData(
        domain,
        types,
        verdictValue
      );
      await escrow.verifyAndSettleWithAI(
        1,
        94,
        reportURI,
        sigDeadline,
        validSig
      );

      const deal = await escrow.getDeal(1);
      expect(deal.status).to.equal(4n); // DealStatus.Released
      expect(deal.aiScore).to.equal(94n);

      // Total fee = 0.50% of 2,000 USDC = 10 USDC
      // Provider receives 1,990 USDC
      expect(await usdc.balanceOf(provider.address)).to.equal(
        1_990n * 10n ** 6n
      );
      // 20% of 10 USDC = 2 USDC to Treasury; 80% = 8 USDC to Stakers (Juror1: 2/3, Client: 1/3)
      expect(await usdc.balanceOf(treasury.address)).to.equal(2n * 10n ** 6n);
      const jurorEarned = await staking.earned(
        juror1.address,
        await usdc.getAddress()
      );
      const clientEarned = await staking.earned(
        client.address,
        await usdc.getAddress()
      );
      expect(jurorEarned + clientEarned).to.be.closeTo(8n * 10n ** 6n, 2n);
    });

    it("automatically burns 20% of protocol fees when deal is denominated in $VPACT", async function () {
      const { pact, staking, escrow, client, provider, juror1 } =
        await deployProtocolFixture();

      await pact
        .connect(juror1)
        .approve(await staking.getAddress(), ethers.parseEther("1000"));
      await staking.connect(juror1).stake(ethers.parseEther("1000"));

      const amount = ethers.parseEther("1000"); // 1,000 VPACT deal, 1% standard fee = 10 VPACT
      const deadline = (await time.latest()) + 86400;
      await pact.connect(client).approve(await escrow.getAddress(), amount);
      await escrow
        .connect(client)
        .createDeal(
          provider.address,
          await pact.getAddress(),
          amount,
          deadline,
          80,
          ethers.id("spec"),
          "ipfs://meta"
        );

      await escrow.connect(client).approveAndRelease(1);

      // 20% of 10 VPACT = 2 VPACT burned on-chain!
      expect(await pact.totalBurned()).to.equal(ethers.parseEther("2"));
      expect(await pact.balanceOf(provider.address)).to.equal(
        ethers.parseEther("990")
      );
    });
  });

  describe("4. Decentralized Juror Arbitration & Timelock Safety Valves", function () {
    it("resolves disputes via stake-weighted juror voting and prevents Sybil unstaking", async function () {
      const { pact, staking, escrow, client, provider, juror1, juror2 } =
        await deployProtocolFixture();

      // Juror1 stakes 3,000 VPACT; Juror2 stakes 1,500 VPACT
      await pact
        .connect(juror1)
        .approve(await staking.getAddress(), ethers.parseEther("3000"));
      await staking.connect(juror1).stake(ethers.parseEther("3000"));

      await pact
        .connect(juror2)
        .approve(await staking.getAddress(), ethers.parseEther("1500"));
      await staking.connect(juror2).stake(ethers.parseEther("1500"));

      // Client creates 1 ETH deal
      const ethAmount = ethers.parseEther("1");
      const deadline = (await time.latest()) + 86400 * 5;
      await escrow
        .connect(client)
        .createDeal(
          provider.address,
          ethers.ZeroAddress,
          ethAmount,
          deadline,
          90,
          ethers.id("eth-spec"),
          "ipfs://eth-deal",
          { value: ethAmount }
        );

      await escrow
        .connect(provider)
        .submitDeliverable(1, ethers.id("proof"), "ipfs://proof");

      await escrow.connect(client).raiseDispute(1, "ipfs://dispute-reason");

      // Conflict of interest check
      await expect(
        escrow.connect(client).castJurorVote(1, false)
      ).to.be.revertedWithCustomError(escrow, "JurorConflictOfInterest");

      // Juror1 (3,000 VPACT) votes FOR provider; Juror2 (1,500 VPACT) votes FOR client
      await escrow.connect(juror1).castJurorVote(1, true);
      await escrow.connect(juror2).castJurorVote(1, false);

      // Sybil protection: Juror1 cannot unstake before voting period ends!
      await expect(
        staking.connect(juror1).withdraw(ethers.parseEther("500"))
      ).to.be.revertedWithCustomError(staking, "StakeLockedByActiveVote");

      // Advance past 3-day voting period
      await time.increase(3 * 86400 + 10);

      const provBalBefore = await ethers.provider.getBalance(provider.address);
      await escrow.resolveDispute(1);
      const provBalAfter = await ethers.provider.getBalance(provider.address);

      // 1.50% dispute fee on 1 ETH = 0.015 ETH -> Provider gets 0.985 ETH
      expect(provBalAfter - provBalBefore).to.equal(ethers.parseEther("0.985"));

      // Juror1 can now withdraw stake and claim ETH Real Yield!
      expect(
        await staking.earned(juror1.address, ethers.ZeroAddress)
      ).to.be.gt(0n);
      await staking.connect(juror1).withdraw(ethers.parseEther("500"));
    });

    it("refunds 100% with zero fee if provider misses deadline without submission", async function () {
      const { escrow, client, provider } = await deployProtocolFixture();
      const ethAmount = ethers.parseEther("0.5");
      const deadline = (await time.latest()) + 3600;

      await escrow
        .connect(client)
        .createDeal(
          provider.address,
          ethers.ZeroAddress,
          ethAmount,
          deadline,
          85,
          ethers.id("spec"),
          "ipfs://meta",
          { value: ethAmount }
        );

      await time.increase(3601);

      const balBefore = await ethers.provider.getBalance(client.address);
      const tx = await escrow.connect(client).claimExpiredRefund(1);
      const receipt = await tx.wait();
      const gasCost = receipt!.gasUsed * receipt!.gasPrice;
      const balAfter = await ethers.provider.getBalance(client.address);

      expect(balAfter + gasCost - balBefore).to.equal(ethAmount);
    });
  });
});
