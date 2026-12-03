import { ethers, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const deployFile = path.join(
    __dirname,
    "..",
    "deployments",
    `${network.name}.json`
  );
  const deployment = JSON.parse(fs.readFileSync(deployFile, "utf8"));
  const [deployer] = await ethers.getSigners();

  const bal = await ethers.provider.getBalance(deployer.address);
  console.log(`Deployer remaining balance: ${ethers.formatEther(bal)} ETH`);

  const pact = await ethers.getContractAt(
    "PactToken",
    deployment.contracts.PactToken
  );
  const usdc = await ethers.getContractAt(
    "MockUSDC",
    deployment.contracts.MockUSDC
  );
  const staking = await ethers.getContractAt(
    "RealYieldStaking",
    deployment.contracts.RealYieldStaking
  );
  const escrow = await ethers.getContractAt(
    "VeriPactEscrow",
    deployment.contracts.VeriPactEscrow
  );

  // Create a deterministic demo provider wallet and send tiny gas (0.00015 ETH)
  const demoProvider = new ethers.Wallet(
    ethers.id("veripact-demo-provider-v1"),
    ethers.provider
  );
  console.log(`Demo Provider: ${demoProvider.address}`);

  await (
    await deployer.sendTransaction({
      to: demoProvider.address,
      value: ethers.parseEther("0.00015"),
    })
  ).wait();

  // 1. Stake 2,500 VPACT so protocol has live TVL, 50% fee discount, and Juror status
  const stakeAmt = ethers.parseEther("2500");
  await (await pact.approve(await staking.getAddress(), stakeAmt)).wait();
  await (await staking.stake(stakeAmt)).wait();
  console.log("✅ Staked 2,500 VPACT on Base Sepolia");

  const deadline = Math.floor(Date.now() / 1000) + 14 * 86400;

  // 2. Deal #1: 1,200 USDC Escrow -> Settle to generate live USDC Real Yield!
  const deal1Amt = 1_200n * 10n ** 6n;
  await (await usdc.approve(await escrow.getAddress(), deal1Amt)).wait();
  const meta1 = JSON.stringify({
    title: "Smart Contract Gas Optimization & Base Builder Attribution",
    specification:
      "Integrate ERC-8021 Base Builder Codes dataSuffix and optimize storage packing in escrow settlement.",
  });
  await (
    await escrow.createDeal(
      demoProvider.address,
      await usdc.getAddress(),
      deal1Amt,
      deadline,
      85,
      ethers.id(meta1),
      meta1
    )
  ).wait();
  await (await escrow.approveAndRelease(1)).wait();
  console.log("✅ Settled Deal #1 (1,200 USDC) -> Real Yield live!");

  // 3. Deal #2: 1,000 VPACT Escrow -> Settle to trigger automated on-chain $VPACT burn!
  const deal2Amt = ethers.parseEther("1000");
  await (await pact.approve(await escrow.getAddress(), deal2Amt)).wait();
  const meta2 = JSON.stringify({
    title: "Autonomous Agent x402 Webhook Adapter",
    specification:
      "Implement signed HTTP 402 payment callback handler for agent-to-agent task settlement.",
  });
  await (
    await escrow.createDeal(
      demoProvider.address,
      await pact.getAddress(),
      deal2Amt,
      deadline,
      85,
      ethers.id(meta2),
      meta2
    )
  ).wait();
  await (await escrow.approveAndRelease(2)).wait();
  console.log("✅ Settled Deal #2 (1,000 VPACT) -> Deflationary burn live!");

  // 4. Deal #3: 2,500 USDC Active Deal with Submitted Deliverable (ready for live AI Audit!)
  const deal3Amt = 2_500n * 10n ** 6n;
  await (await usdc.approve(await escrow.getAddress(), deal3Amt)).wait();
  const meta3 = JSON.stringify({
    title: "Build TypeScript SDK for Base ERC-4337 Gas Paymaster",
    specification:
      "Deliver a TypeScript module exporting sponsorUserOperation() with viem types, fallback error handling, and unit test suite covering valid sponsorship and signature verification.",
  });
  await (
    await escrow.createDeal(
      demoProvider.address,
      await usdc.getAddress(),
      deal3Amt,
      deadline,
      85,
      ethers.id(meta3),
      meta3
    )
  ).wait();

  const sampleDeliv =
    "Repository PR: https://github.com/Obilir020/veripact/pull/1\n\nexport async function sponsorUserOperation(userOp: UserOperation, entryPoint: Address) {\n  if (!userOp.sender) throw new Error('Invalid sender');\n  return await verifyAndSignPaymasterData(userOp, entryPoint);\n}\n\nUnit Test Suite (12/12 passed): expect(result.paymasterAndData).toMatch(/^0x/); verified signature recovery & gas limits.";

  await (
    await escrow
      .connect(demoProvider)
      .submitDeliverable(3, ethers.id(sampleDeliv), sampleDeliv)
  ).wait();
  console.log(
    "✅ Created & Submitted Deal #3 (2,500 USDC) -> Ready for 1-click AI Verification!"
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
